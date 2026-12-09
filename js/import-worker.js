import { openDB } from './db.js?v=1.13.0';
import { prepareQuestionImport, prepareQuestionImportFromArchive } from './importer.js?v=1.13.0';

self.addEventListener('message', async event => {
  const { archiveFile, jsonFile, zipFile } = event.data || {};
  let db = null;
  try {
    db = await openDB();
    const draft = archiveFile
      ? await prepareQuestionImportFromArchive(db, archiveFile)
      : await prepareQuestionImport(db, jsonFile, zipFile || null);
    self.postMessage({ ok: true, draft });
  } catch (error) {
    self.postMessage({ ok: false, error: error?.message || 'Falha ao analisar o pacote.' });
  } finally {
    db?.close();
  }
});
