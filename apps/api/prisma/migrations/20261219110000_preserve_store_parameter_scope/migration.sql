BEGIN;

ALTER TABLE "ParameterValue"
    DROP CONSTRAINT "ParameterValue_storeId_fkey",
    ADD CONSTRAINT "ParameterValue_storeId_fkey"
        FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The FK moves storeId. Move the matching lookup key in the same row update.
-- Existing orphans cannot be assigned to a store based on their key alone.
CREATE FUNCTION sync_parameter_store_key() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."tenantKey" <> 'STORE:' || OLD."storeId"::text THEN
        RAISE foreign_key_violation USING
            MESSAGE = 'Inconsistent store parameter binding',
            CONSTRAINT = 'ParameterValue_storeId_fkey';
    END IF;
    NEW."tenantKey" := 'STORE:' || NEW."storeId"::text;
    RETURN NEW;
END;
$$;

CREATE TRIGGER parameter_store_key_on_renumber
    BEFORE UPDATE OF "storeId" ON "ParameterValue"
    FOR EACH ROW WHEN (OLD."storeId" <> NEW."storeId")
    EXECUTE FUNCTION sync_parameter_store_key();

COMMIT;
