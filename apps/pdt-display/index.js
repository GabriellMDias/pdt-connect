import { registerRootComponent } from 'expo';

import App from './App';
import { initializeDisplayStorage, recordStorageError } from './src/storage';

try {
  initializeDisplayStorage();
} catch (error) {
  // A falha fica disponível ao futuro heartbeat e não interrompe o player.
  if (error?.name === 'DisplayStorageError') recordStorageError(error);
}

registerRootComponent(App);
