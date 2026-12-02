/**
 * Entry point for development and production PWA builds.
 */
import 'regenerator-runtime/runtime';
import { createRoot } from 'react-dom/client';
import App from './App';
import React from 'react';

/**
 * EXTENSIONS AND MODES
 * =================
 * pluginImports.js is dynamically generated from extension and mode
 * configuration at build time.
 *
 * pluginImports.js imports all of the modes and extensions and adds them
 * to the window for processing.
 */
import { modes as defaultModes, extensions as defaultExtensions } from './pluginImports';
import { authorizePilotViewer } from './utils/pilotViewerLaunch';
import loadDynamicConfig from './loadDynamicConfig';
import { BOOT_ERROR_COPY, failBoot } from './utils/bootScreen';
export { history } from './utils/history';
export { preserveQueryParameters, preserveQueryStrings } from './utils/preserveQueryParameters';

const pilotLaunch = new URLSearchParams(window.location.search).has('launch');
(pilotLaunch ? Promise.resolve(null) : loadDynamicConfig(window.config))
  .then(async config_json => {
    // Reset Dynamic config if defined
    if (config_json !== null) {
      window.config = config_json;
    }

    /**
     * Combine our appConfiguration with installed extensions and modes.
     * In the future appConfiguration may contain modes added at runtime.
     *  */
    await authorizePilotViewer(window.config);
    const appProps = {
      config: window ? window.config : {},
      defaultExtensions,
      defaultModes,
    };

    const container = document.getElementById('root');

    const root = createRoot(container);
    root.render(React.createElement(App, appProps));
  })
  .catch(error => {
    if (pilotLaunch && window.parent !== window) {
      window.parent.postMessage({ type: 'pilot-viewer-denied' }, '*');
    }
    failBoot(pilotLaunch ? {
      title: 'Viewer access required',
      message: 'Reopen this study from your signed-in dashboard or User Admin.',
    } : BOOT_ERROR_COPY.appStart, error);
  });
