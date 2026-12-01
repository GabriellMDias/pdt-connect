const assert = require('node:assert/strict');
const { test } = require('node:test');
const { existsSync, readFileSync } = require('node:fs');
const { createContentFixture, credential, sha256 } = require('./support/content-fixture.cjs');

const observedAt = new Date('2026-09-05T18:00:00.000Z');
const id = (value) => `40000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const oldMedia = media(11, 'mídia inicial');
const newMedia = media(12, 'mídia seguinte');
const oldImage = productImage('a', 'imagem inicial');
const newImage = productImage('b', 'imagem seguinte');

function media(number, label) {
  const bytes = Buffer.from(label);
  const mediaId = id(number);
  return {
    bytes,
    item: {
      itemId: id(number + 100),
      order: number,
      media: {
        id: mediaId, originalName: `${number}.png`, type: 'IMAGE', mimeType: 'image/png',
        sizeBytes: bytes.length, sha256: sha256(bytes), downloadUrl: `/displays/content/media/${mediaId}`,
        widthPixels: null, heightPixels: null, durationSeconds: null,
      },
    },
  };
}

function productImage(character, label) {
  const bytes = Buffer.from(label);
  const imghash = character.repeat(40);
  return { bytes, imghash, url: `/displays/content/product-images/${id(5)}/123/${imghash}` };
}

function manifest(revision, mediaItems, image) {
  const productsRevision = String(revision).repeat(64);
  return {
    displayId: credential.displayId,
    revision,
    timeZone: 'America/Sao_Paulo',
    serverTime: observedAt.toISOString(),
    upToDate: false,
    productsRevision,
    productsGeneratedAt: observedAt.toISOString(),
    productsAvailable: true,
    playlists: mediaItems.length === 0 ? [] : [{
      assignmentId: id(2), playlistId: id(3), title: 'Playlist sintética', order: 0,
      active: true, defaultDisplaySeconds: 10,
      schedule: {
        type: 'WEEKLY', weekdays: [1, 2, 3, 4, 5, 6, 7],
        specificStartLocal: null, specificEndLocal: null, dailyStartTime: null,
        dailyEndTime: null, validFromLocalDate: null, validUntilLocalDate: null,
      },
      items: mediaItems.map(({ item }) => item),
    }],
    productListings: image ? [{
      id: id(5), assignmentId: id(6), description: 'Listagem sintética',
      store: { id: 1, description: null, storeName: 'Loja sintética' },
      order: 0, active: true, status: 'ACTIVE', revision: productsRevision,
      generatedAt: observedAt.toISOString(),
      products: [{
        idProduto: 123, descricaoLojaVirtual: null, descricaoCompleta: 'Produto sintético',
        descricao: 'Produto sintético', codigoBarras: '00123', precoNormal: `${revision}.90`,
        precoOferta: null, precoConnect: null, emOferta: false, destaque: true,
        possuiImagem: true, imghash: image.imghash, imageDownloadUrl: image.url,
        imageSizeBytes: image.bytes.length, imageMimeType: 'image/jpeg',
      }],
    }] : [],
  };
}

async function installInitial(fixture, app) {
  const initial = manifest(1, [oldMedia], oldImage);
  fixture.setManifest(initial);
  fixture.setDownload(oldMedia.item.media.downloadUrl, oldMedia.bytes);
  fixture.setDownload(oldImage.url, oldImage.bytes);
  const result = await app.sync.synchronizeDisplayContent(credential);
  assert.equal(result.changed, true);
  assert.equal(result.downloadedMediaCount, 1);
  assert.equal(result.downloadedProductImageCount, 1);
  return initial;
}

async function readActive(app) {
  const state = await app.store.loadProgrammingState();
  const active = await app.store.loadManifest('active', state.active?.revision, credential.displayId);
  return { state, active, products: await app.products.loadActiveProductSnapshot() };
}

test('preserva mídia e preços ACTIVE após falha parcial e retoma pelo disco sem repetir download validado', async (t) => {
  const fixture = await createContentFixture(t);
  let app = fixture.openApp();
  const initial = await installInitial(fixture, app);
  const current = app.player.buildPlaybackSequence(initial, observedAt)[0];
  const beforeFailure = await readActive(app);
  const previousProductPath = beforeFailure.products.listings[0].products[0].localImagePath;
  const next = manifest(2, [oldMedia, newMedia], newImage);
  fixture.setManifest(next);
  fixture.setDownload(newMedia.item.media.downloadUrl, newMedia.bytes);
  fixture.setDownload(newImage.url, null);
  const notifications = [];
  const unsubscribe = app.activation.subscribeToActiveContent((active) => notifications.push(active.revision));
  t.after(unsubscribe);

  await assert.rejects(app.sync.synchronizeDisplayContent(credential), /503/);
  const failed = await readActive(app);
  assert.equal(failed.state.active.revision, 1);
  assert.equal(failed.state.staging.revision, 2);
  assert.equal(failed.state.staging.validationStatus, 'PENDING');
  assert.deepEqual(failed.active, initial);
  assert.deepEqual(failed.products, beforeFailure.products);
  assert.deepEqual(notifications, []);
  assert.deepEqual(readFileSync(previousProductPath), oldImage.bytes);
  const downloaded = (await app.store.loadMediaIndex()).find((entry) => entry.id === newMedia.item.media.id);
  assert.equal(downloaded.status, 'VALIDATED');
  assert.deepEqual(readFileSync(downloaded.localPath), newMedia.bytes);
  const diagnostics = await app.sync.collectContentTelemetry(credential.displayId);
  assert.equal(diagnostics.activeRevision, 1);
  assert.equal(diagnostics.configuredRevision, 2);
  assert.equal(diagnostics.products.pendingImageDownloads, 1);
  assert.equal(diagnostics.products.lastError.code, 'content_download_failed');

  app = fixture.openApp();
  assert.deepEqual(await readActive(app), failed);
  const activations = [];
  t.after(app.activation.subscribeToActiveContent(async (active) => {
    activations.push({
      revision: active.revision,
      stored: (await readActive(app)).products.revision,
      transition: app.player.playerTransitionForActiveManifest(active, current, observedAt),
    });
  }));
  fixture.setDownload(newImage.url, newImage.bytes);
  fixture.requests.length = 0;
  const retry = await app.sync.synchronizeDisplayContent(credential);
  assert.equal(retry.reusedMediaCount, 2);
  assert.equal(retry.downloadedMediaCount, 0);
  assert.equal(retry.downloadedProductImageCount, 1);
  assert.deepEqual(fixture.requests.map(({ pathname }) => pathname), [
    '/api/displays/content/manifest', `/api${newImage.url}`,
  ]);
  assert.equal(fixture.requests[0].searchParams.get('revision'), '1');
  assert.equal(fixture.requests[0].searchParams.get('productsRevision'), initial.productsRevision);
  assert.deepEqual(activations, [{ revision: 2, stored: next.productsRevision, transition: 'KEEP_CURRENT' }]);
  const recovered = await readActive(app);
  assert.equal(recovered.state.staging, null);
  assert.deepEqual(recovered.active, next);
  const product = recovered.products.listings[0].products[0];
  assert.equal(product.precoNormal, '2.90');
  assert.deepEqual(readFileSync(product.localImagePath), newImage.bytes);
  assert.equal(existsSync(previousProductPath), false);
  const healthy = await app.sync.collectContentTelemetry(credential.displayId);
  assert.equal(healthy.activeRevision, 2);
  assert.equal(healthy.lastDownloadError, null);
  assert.equal(healthy.products.lastError, null);
});

test('rejeita resposta indisponível, manifesto antigo e mídia com hash errado mantendo o snapshot em uso', async (t) => {
  const fixture = await createContentFixture(t);
  const app = fixture.openApp();
  const initial = await installInitial(fixture, app);
  const current = app.player.buildPlaybackSequence(initial, observedAt)[0];
  const previousMediaPath = (await app.store.loadMediaIndex())[0].localPath;
  const activations = [];
  t.after(app.activation.subscribeToActiveContent((active) => activations.push(active.revision)));
  fixture.setManifest(null);
  await assert.rejects(app.sync.synchronizeDisplayContent(credential), { status: 503, code: 'fixture_unavailable' });
  assert.equal((await readActive(app)).state.staging, null);

  const next = manifest(3, [oldMedia], oldImage);
  fixture.setManifest(next);
  await app.sync.synchronizeDisplayContent(credential);
  activations.length = 0;
  fixture.setManifest(initial);
  await assert.rejects(app.sync.synchronizeDisplayContent(credential), /anterior à ACTIVE/);

  fixture.setManifest({ ...manifest(4, [newMedia], oldImage), displayId: id(99) });
  await assert.rejects(app.sync.synchronizeDisplayContent(credential), { code: 'invalid_content_manifest' });
  fixture.setManifest(manifest(4, [newMedia], oldImage));
  fixture.setDownload(newMedia.item.media.downloadUrl, Buffer.alloc(newMedia.bytes.length));
  await assert.rejects(app.sync.synchronizeDisplayContent(credential), { code: 'INVALID_TEMPORARY_FILE', message: /hash recebido/ });
  const state = await readActive(app);
  assert.deepEqual(state.active, next);
  assert.equal(state.products.revision, next.productsRevision);
  assert.equal(state.state.staging.validationStatus, 'PENDING');
  assert.equal(app.player.playerTransitionForActiveManifest(state.active, current, observedAt), 'KEEP_CURRENT');
  assert.deepEqual(readFileSync(previousMediaPath), oldMedia.bytes);
  assert.deepEqual(activations, []);
});

test('SQLite desfaz a retirada da ACTIVE quando a promoção falha após apagar a revisão anterior', async (t) => {
  const fixture = await createContentFixture(t);
  let app = fixture.openApp();
  const initial = await installInitial(fixture, app);
  const oldProducts = (await readActive(app)).products;
  const next = manifest(2, [oldMedia], oldImage);
  fixture.setManifest(next);
  fixture.db.exec(`
    CREATE TRIGGER fail_product_promotion BEFORE UPDATE OF status ON product_revisions
    WHEN NEW.status = 'ACTIVE'
    BEGIN
      SELECT RAISE(ABORT, 'Falha sintética durante promoção');
    END;
  `);
  const activations = [];
  t.after(app.activation.subscribeToActiveContent((active) => activations.push(active.revision)));
  await assert.rejects(app.sync.synchronizeDisplayContent(credential), /Falha sintética durante promoção/);
  assert.deepEqual(activations, []);
  app = fixture.openApp();
  const rolledBack = await readActive(app);
  assert.deepEqual(rolledBack.active, initial);
  assert.deepEqual(rolledBack.products, oldProducts);
  assert.equal(rolledBack.state.staging.revision, 2);
  fixture.db.exec('DROP TRIGGER fail_product_promotion');
  const retry = await app.sync.synchronizeDisplayContent(credential);
  assert.equal(retry.downloadedProductImageCount, 0);
  assert.equal(retry.reusedProductImageCount, 1);
  assert.deepEqual((await readActive(app)).active, next);
  assert.equal((await readActive(app)).products.listings[0].products[0].precoNormal, '2.90');
});

test('revisão vazia encerra a seleção e só remove o arquivo anterior depois que o player o libera', async (t) => {
  const fixture = await createContentFixture(t);
  let app = fixture.openApp();
  const initial = await installInitial(fixture, app);
  const current = app.player.buildPlaybackSequence(initial, observedAt)[0];
  await app.telemetry.setPlayerPlaying(current, observedAt.toISOString());
  const previousMediaPath = (await app.store.loadMediaIndex())[0].localPath;
  const empty = manifest(2, [], null);
  fixture.setManifest(empty);
  const transitions = [];
  t.after(app.activation.subscribeToActiveContent((active) => {
    transitions.push(app.player.playerTransitionForActiveManifest(active, current, observedAt));
  }));

  await app.sync.synchronizeDisplayContent(credential);
  assert.deepEqual(transitions, ['RESET_TO_IDLE']);
  assert.equal(existsSync(previousMediaPath), true);
  assert.equal((await app.store.loadMediaIndex())[0].status, 'ORPHAN_CANDIDATE');
  await app.telemetry.setPlayerIdle('IDLE_NO_SCHEDULE');

  app = fixture.openApp();
  assert.deepEqual((await readActive(app)).active, empty);
  assert.deepEqual((await readActive(app)).products.listings, []);
  fixture.setManifest({
    displayId: credential.displayId, revision: 2, timeZone: empty.timeZone,
    serverTime: empty.serverTime, upToDate: true, productsAvailable: true,
    productsRevision: empty.productsRevision,
  });
  const result = await app.sync.synchronizeDisplayContent(credential);
  assert.equal(result.changed, false);
  assert.equal(existsSync(previousMediaPath), false);
  assert.deepEqual(await app.store.loadMediaIndex(), []);
});
