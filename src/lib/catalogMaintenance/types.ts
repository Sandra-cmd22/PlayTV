/** Códigos de pendência — não apagar dados; marcar para revisão humana. */
export type CatalogPendenciaCodigo =
  | 'import_bloqueado'
  | 'drive_id_conflito'
  | 'link_revisar'
  | 'tmdb_ausente'
  | 'tmdb_revisar'
  | 'audio_nao_identificado'
  | 'titulo_corrigido_auto'
  | 'link_ausente'
  | 'tmdb_duplicado';

export interface CatalogPendencia {
  codigo: CatalogPendenciaCodigo;
  mensagem: string;
  desde?: string;
}

export type CatalogIssueSeverity = 'erro' | 'aviso';

export interface CatalogIssue {
  severity: CatalogIssueSeverity;
  codigo: CatalogPendenciaCodigo | 'import_bloqueado';
  tituloId: string;
  titulo?: string;
  mensagem: string;
  fileId?: string;
}

export interface CatalogValidateReport {
  geradoEm: string;
  totalItens: number;
  erros: CatalogIssue[];
  avisos: CatalogIssue[];
  driveConflitos: { fileId: string; tituloIds: string[]; titulos: string[] }[];
}