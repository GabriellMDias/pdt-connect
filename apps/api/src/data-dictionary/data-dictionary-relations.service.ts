import { Injectable } from "@nestjs/common";
import { DataDictionarySource, Prisma } from "@prisma/client";
import { IntrospectedRelation } from "src/report-data-sources/report-data-source.types";

@Injectable()
export class DataDictionaryRelationsService {
  async sync(
    tx: Prisma.TransactionClient,
    source: DataDictionarySource,
    relations: IntrospectedRelation[],
    scope?: { schemaName: string; objectName: string },
    origin: "POSTGRES" | "PRISMA" = "POSTGRES",
  ) {
    // Serialize discovery for the same source, including imports in opposite order.
    // Transaction-scoped and parameterized: no changes to the inspected database.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(76421831)::text`;
    const entities = await tx.dataDictionaryEntity.findMany({
      where: { source },
      include: { fields: true },
    });
    const key = (schema: string, object: string) =>
      JSON.stringify([schema, object]);
    const byName = new Map(
      entities.map((entity) => [
        key(entity.schemaName, entity.objectName),
        entity,
      ]),
    );
    const scopeEntity =
      scope && byName.get(key(scope.schemaName, scope.objectName));
    if (scope && !scopeEntity) return;
    const existing = await tx.dataDictionaryRelation.findMany({
      where: {
        origin: { in: ["PRISMA", "POSTGRES"] },
        sourceEntity: { source },
        ...(scopeEntity
          ? {
              OR: [
                { sourceEntityId: scopeEntity.id },
                { targetEntityId: scopeEntity.id },
              ],
            }
          : {}),
      },
    });
    const seen = new Set<number>();
    for (const relation of relations) {
      const from = byName.get(
        key(relation.sourceSchemaName, relation.sourceObjectName),
      );
      const to = byName.get(
        key(relation.targetSchemaName, relation.targetObjectName),
      );
      if (!from?.isPresent || !to?.isPresent || !relation.fieldPairs.length)
        continue;
      if (scopeEntity && from.id !== scopeEntity.id && to.id !== scopeEntity.id)
        continue;
      const pairs = relation.fieldPairs.map((pair) => ({
        from: from.fields.find(
          (field) =>
            field.columnName === pair.sourceColumnName &&
            field.isPresent &&
            !field.sensitive,
        ),
        to: to.fields.find(
          (field) =>
            field.columnName === pair.targetColumnName &&
            field.isPresent &&
            !field.sensitive,
        ),
      }));
      if (pairs.some((pair) => !pair.from || !pair.to)) continue;
      if (
        origin === "POSTGRES" &&
        existing.some(
          (item) =>
            item.origin === "PRISMA" &&
            item.sourceEntityId === from.id &&
            item.targetEntityId === to.id &&
            pairIdentity(item.fieldPairs) === pairIdentity(relation.fieldPairs),
        )
      )
        continue;
      // IDs survive Prisma @map/@@map changes; include every composite pair,
      // because two relations can share their first pair and still differ.
      const physicalKey =
        origin === "PRISMA"
          ? JSON.stringify([
              origin,
              from.id,
              to.id,
              pairs
                .map((pair) => [pair.from!.id, pair.to!.id])
                .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
            ])
          : JSON.stringify([
              origin,
              relation.sourceSchemaName,
              relation.sourceObjectName,
              relation.name,
            ]);
      const legacyCandidates =
        origin === "PRISMA"
          ? existing.filter(
              (item) =>
                item.origin === "PRISMA" &&
                item.sourceEntityId === from.id &&
                item.targetEntityId === to.id &&
                (pairIdentity(item.fieldPairs) ===
                  pairIdentity(relation.fieldPairs) ||
                  (legacyPrismaRelationName(item.physicalKey) ===
                    relation.name &&
                    item.sourceFieldId === pairs[0].from!.id &&
                    item.targetFieldId === pairs[0].to!.id &&
                    Array.isArray(item.fieldPairs) &&
                    item.fieldPairs.length === pairs.length)),
            )
          : [];
      const prior =
        existing.find(
          (item) =>
            item.sourceEntityId === from.id && item.physicalKey === physicalKey,
        ) ??
        (legacyCandidates.length === 1 ? legacyCandidates[0] : undefined) ??
        (origin === "PRISMA"
          ? existing.find(
              (item) =>
                item.origin === "POSTGRES" &&
                item.sourceEntityId === from.id &&
                item.targetEntityId === to.id &&
                pairIdentity(item.fieldPairs) ===
                  pairIdentity(relation.fieldPairs),
            )
          : undefined);
      // Ambiguous legacy rows cannot safely donate curated state. Leave them
      // unavailable instead of creating a new automatically enabled relation.
      if (!prior && legacyCandidates.length > 1) continue;
      const data = {
        sourceEntityId: from.id,
        targetEntityId: to.id,
        sourceFieldId: pairs[0].from!.id,
        targetFieldId: pairs[0].to!.id,
        relationType: relation.relationType,
        fieldPairs: relation.fieldPairs,
        origin,
        physicalKey,
        isPresent: true,
      };
      if (prior) {
        await tx.dataDictionaryRelation.update({
          where: { id: prior.id },
          data,
        });
        // Later discoveries in this same transaction must see adopted origins
        // and keys, not the stale snapshot taken before reconciliation.
        Object.assign(prior, data);
        seen.add(prior.id);
      } else {
        // Curated names may match a physical constraint. Keep both without overwriting either.
        let name = relation.name;
        let suffix = 0;
        while (
          await tx.dataDictionaryRelation.findFirst({
            where: { sourceEntityId: from.id, name },
            select: { id: true },
          })
        ) {
          name = `${relation.name} (${origin}${++suffix > 1 ? ` ${suffix}` : ""})`;
        }
        const created = await tx.dataDictionaryRelation.create({
          data: { ...data, name },
        });
        existing.push(created);
        seen.add(created.id);
      }
    }
    const missingIds = existing
      .filter((item) => item.origin === origin && !seen.has(item.id))
      .map((item) => item.id);
    if (missingIds.length)
      await tx.dataDictionaryRelation.updateMany({
        where: { id: { in: missingIds } },
        data: { isPresent: false },
      });
  }
}

function legacyPrismaRelationName(
  physicalKey: string | null,
): string | undefined {
  if (!physicalKey) return undefined;
  try {
    const parts: unknown = JSON.parse(physicalKey);
    if (
      Array.isArray(parts) &&
      parts.length === 4 &&
      parts[0] === "PRISMA" &&
      parts.slice(1).every((part) => typeof part === "string")
    )
      return parts[3];
  } catch {
    /* Legacy or manually authored keys are not a stable identity. */
  }
  return undefined;
}

function pairIdentity(value: Prisma.JsonValue | undefined): string {
  if (!Array.isArray(value)) return "";
  return JSON.stringify(
    value
      .map((pair) => {
        if (!pair || typeof pair !== "object" || Array.isArray(pair))
          return null;
        return [pair.sourceColumnName, pair.targetColumnName];
      })
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}
