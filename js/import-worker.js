import { openDB } from './db.js?v=1.10.4';
import { prepareQuestionImport, prepareQuestionImportFromArchive } from './importer.js?v=1.10.4';

self.addEventListener('message', async event => {
  const { archiveFile, jsonFile, zipFile } = event.data || {};
  try {
    const db = await openDB();
    const draft = archiveFile
      ? await prepareQuestionImportFromArchive(db, archiveFile)
      : await prepareQuestionImport(db, jsonFile, zipFile || null);
    self.postMessage({ ok: true, draft });
    db.close();
  } catch (error) {
    self.postMessage({ ok: false, error: error?.message || 'Falha ao analisar o pacote.' });
  }
});
