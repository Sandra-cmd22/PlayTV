export type { CatalogPendencia, CatalogIssue, CatalogValidateReport } from './types.js';
export type { IncomingDriveConflictDetail } from './validate.js';
export {
  validateCatalogItems,
  findIncomingDriveConflicts,
  isAuthorizedSharedDriveFile,
  pendenciasFromValidation,
} from './validate.js';
export { catalogoToValidateItems, tituloToValidateItem } from './catalogAdapter.js';
export { applySafeFixes } from './applySafeFixes.js';
export { cleanCatalogTitle, titleNeedsCleaning } from './titleClean.js';
export {
  inferAudioIdiomaFromLink,
  isGenericPlaybackLabel,
  audioMenuLabelFromIdioma,
  type AudioIdioma,
} from './audioLink.js';
export { parseDriveFileId, findDriveFileConflicts, isSameCatalogWorkTitle } from './driveIndex.js';