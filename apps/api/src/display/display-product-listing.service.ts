import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DisplayProductListingStatus, Prisma } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { CreateDisplayProductListingAssignmentDto } from "./dto/create-display-product-listing-assignment.dto";
import { ListAvailableDisplayProductListingsQueryDto } from "./dto/list-available-display-product-listings.query.dto";
import { ReorderDisplayProductListingAssignmentsDto } from "./dto/reorder-display-product-listing-assignments.dto";
import { ToggleDisplayProductListingAssignmentDto } from "./dto/toggle-display-product-listing-assignment.dto";

const STORE_SELECT = {
  id: true,
  description: true,
  storeName: true,
  activeStatus: true,
} as const;

const ASSIGNMENT_INCLUDE = {
  listing: {
    include: {
      store: { select: STORE_SELECT },
      _count: { select: { products: true } },
    },
  },
} satisfies Prisma.DisplayProductListingAssignmentInclude;

const AVAILABLE_LISTING_INCLUDE = {
  store: { select: STORE_SELECT },
  _count: { select: { products: true } },
} satisfies Prisma.DisplayProductListingInclude;

@Injectable()
export class DisplayProductListingAssignmentService {
  constructor(private readonly prisma: PrismaService) {}

  async list(displayId: string) {
    const display = await this.prisma.display.findUnique({
      where: { id: displayId },
      select: {
        id: true,
        storeId: true,
        productListingAssignments: {
          orderBy: { position: "asc" },
          include: ASSIGNMENT_INCLUDE,
        },
      },
    });
    if (!display) throw this.displayNotFound();

    const highlightCounts = await this.countHighlights(
      display.productListingAssignments.map((item) => item.listingId),
    );
    return {
      displayId: display.id,
      displayStoreId: display.storeId,
      items: display.productListingAssignments.map((assignment) =>
        this.toAssignment(
          assignment,
          highlightCounts.get(assignment.listingId) ?? 0,
        ),
      ),
    };
  }

  async listAvailable(
    displayId: string,
    query: ListAvailableDisplayProductListingsQueryDto,
  ) {
    const display = await this.prisma.display.findUnique({
      where: { id: displayId },
      select: { id: true, storeId: true },
    });
    if (!display) throw this.displayNotFound();

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const where: Prisma.DisplayProductListingWhereInput = {
      status: DisplayProductListingStatus.ACTIVE,
      displayAssignments: { none: { displayId } },
      ...(query.description
        ? {
            description: {
              contains: query.description,
              mode: "insensitive" as const,
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.displayProductListing.findMany({
        where,
        include: AVAILABLE_LISTING_INCLUDE,
        orderBy: [{ description: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.displayProductListing.count({ where }),
    ]);
    return {
      displayId,
      displayStoreId: display.storeId,
      items: items.map((listing) => this.toAvailableListing(listing)),
      total,
      page,
      pageSize,
    };
  }

  async create(
    displayId: string,
    dto: CreateDisplayProductListingAssignmentDto,
  ) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lockDisplay(tx, displayId);
        await this.assertDisplayExists(tx, displayId);
        const listing = await tx.displayProductListing.findUnique({
          where: { id: dto.listingId },
          select: { id: true, status: true },
        });
        if (!listing) throw this.listingNotFound();
        if (listing.status !== DisplayProductListingStatus.ACTIVE) {
          throw new BadRequestException({
            code: "display_product_listing_inactive",
            message:
              "Somente Listagens de Produtos ativas podem ser vinculadas.",
          });
        }

        const lastPosition = await tx.displayProductListingAssignment.aggregate(
          {
            where: { displayId },
            _max: { position: true },
          },
        );
        await tx.displayProductListingAssignment.create({
          data: {
            displayId,
            listingId: dto.listingId,
            position: (lastPosition._max.position ?? -1) + 1,
            active: dto.active ?? true,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException({
          code: "display_product_listing_already_assigned",
          message: "Esta Listagem de Produtos já está vinculada ao Display.",
        });
      }
      throw error;
    }
    return this.list(displayId);
  }

  async toggle(
    displayId: string,
    assignmentId: string,
    dto: ToggleDisplayProductListingAssignmentDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const updated = await tx.displayProductListingAssignment.updateMany({
        where: { id: assignmentId, displayId },
        data: { active: dto.active },
      });
      if (updated.count !== 1) throw this.assignmentNotFound();
    });
    return this.list(displayId);
  }

  async remove(displayId: string, assignmentId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const removed = await tx.displayProductListingAssignment.deleteMany({
        where: { id: assignmentId, displayId },
      });
      if (removed.count !== 1) throw this.assignmentNotFound();

      const remaining = await tx.displayProductListingAssignment.findMany({
        where: { displayId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      await this.replacePositions(
        tx,
        remaining.map((item) => item.id),
      );
    });
    return this.list(displayId);
  }

  async reorder(
    displayId: string,
    dto: ReorderDisplayProductListingAssignmentsDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockDisplay(tx, displayId);
      await this.assertDisplayExists(tx, displayId);
      const current = await tx.displayProductListingAssignment.findMany({
        where: { displayId },
        select: { id: true },
      });
      const currentIds = new Set(current.map((item) => item.id));
      if (
        currentIds.size !== dto.assignmentIds.length ||
        dto.assignmentIds.some((id) => !currentIds.has(id))
      ) {
        throw new BadRequestException({
          code: "display_product_listing_invalid_order",
          message:
            "A nova ordem deve conter todas as associações atuais exatamente uma vez.",
        });
      }
      await this.replacePositions(tx, dto.assignmentIds);
    });
    return this.list(displayId);
  }

  private async countHighlights(listingIds: string[]) {
    if (listingIds.length === 0) return new Map<string, number>();
    const rows = await this.prisma.displayProductListingItem.groupBy({
      by: ["listingId"],
      where: { listingId: { in: listingIds }, highlight: true },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.listingId, row._count._all]));
  }

  private async assertDisplayExists(
    tx: Prisma.TransactionClient,
    displayId: string,
  ) {
    const display = await tx.display.findUnique({
      where: { id: displayId },
      select: { id: true },
    });
    if (!display) throw this.displayNotFound();
  }

  private lockDisplay(tx: Prisma.TransactionClient, displayId: string) {
    return tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"display-product-listings:" + displayId}, 0))::text`;
  }

  private async replacePositions(
    tx: Prisma.TransactionClient,
    assignmentIds: string[],
  ) {
    for (const [index, id] of assignmentIds.entries()) {
      await tx.displayProductListingAssignment.update({
        where: { id },
        data: { position: -(index + 1) },
      });
    }
    for (const [index, id] of assignmentIds.entries()) {
      await tx.displayProductListingAssignment.update({
        where: { id },
        data: { position: index },
      });
    }
  }

  private toAssignment(
    assignment: Prisma.DisplayProductListingAssignmentGetPayload<{
      include: typeof ASSIGNMENT_INCLUDE;
    }>,
    highlightCount: number,
  ) {
    return {
      id: assignment.id,
      position: assignment.position,
      active: assignment.active,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
      listing: {
        id: assignment.listing.id,
        storeId: assignment.listing.storeId,
        description: assignment.listing.description,
        status: assignment.listing.status,
        productCount: assignment.listing._count.products,
        highlightCount,
        store: assignment.listing.store,
      },
    };
  }

  private toAvailableListing(
    listing: Prisma.DisplayProductListingGetPayload<{
      include: typeof AVAILABLE_LISTING_INCLUDE;
    }>,
  ) {
    return {
      id: listing.id,
      storeId: listing.storeId,
      description: listing.description,
      status: listing.status,
      productCount: listing._count.products,
      store: listing.store,
    };
  }

  private displayNotFound() {
    return new NotFoundException({
      code: "display_not_found",
      message: "Display não encontrado.",
    });
  }

  private listingNotFound() {
    return new NotFoundException({
      code: "display_product_listing_not_found",
      message: "Listagem de Produtos não encontrada.",
    });
  }

  private assignmentNotFound() {
    return new NotFoundException({
      code: "display_product_listing_assignment_not_found",
      message: "Vínculo de Listagem de Produtos não encontrado neste Display.",
    });
  }
}
