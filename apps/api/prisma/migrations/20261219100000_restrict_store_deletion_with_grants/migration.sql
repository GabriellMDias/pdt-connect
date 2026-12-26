-- NULL means global access. Never broaden a grant when its store is deleted.
ALTER TABLE "UserPermission"
    DROP CONSTRAINT "UserPermission_storeId_fkey",
    ADD CONSTRAINT "UserPermission_storeId_fkey"
        FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
