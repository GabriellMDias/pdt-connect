-- Report permissions participate in the existing store-scoped grant model.
-- Existing global grants (storeId IS NULL) remain global; store-specific grants
-- can now constrain Data Dictionary parameters that represent Store/Loja.
UPDATE "Permission"
SET "useStorePermission" = true
WHERE "sourceType" = 'REPORT';
