// External

import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import i18n from '@ohif/i18n';
import { I18nextProvider } from 'react-i18next';
import { BrowserRouter, type BrowserRouterProps } from 'react-router-dom';

import Compose from './routes/Mode/Compose';
import { DICOM_STUDY_WITHOUT_SERIES_EVENT } from './routes/Mode/defaultRouteInit';
import {
  ExtensionManager,
  CommandsManager,
  HotkeysManager,
  ServiceProvidersManager,
  SystemContextProvider,
  ViewportRefsProvider,
} from '@ohif/core';
import {
  ThemeWrapper as ThemeWrapperNext,
  NotificationProvider,
  ViewportGridProvider,
  DialogProvider,
  CineProvider,
  TooltipProvider,
  Modal as ModalNext,
  ManagedDialog,
  ModalProvider,
  ViewportDialogProvider,
  UserAuthenticationProvider,
} from '@ohif/ui-next';
// Viewer Project
// TODO: Should this influence study list?
import { AppConfigProvider } from '@state';
import createRoutes from './routes';
import appInit from './appInit.js';
import {
  BOOT_ERROR_COPY,
  failBoot,
  hasStudyRouteMounted,
  markBootReady,
  setBootMessage,
  urlOpensStudy,
} from './utils/bootScreen';
import OpenIdConnectRoutes from './utils/OpenIdConnectRoutes';
import { ShepherdJourneyProvider } from 'react-shepherd';
import './App.css';

let commandsManager: CommandsManager,
  extensionManager: ExtensionManager,
  servicesManager: AppTypes.ServicesManager,
  serviceProvidersManager: ServiceProvidersManager,
  hotkeysManager: HotkeysManager;

const routerFutureFlags: BrowserRouterProps['future'] = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
};

const DICOM_PRELOAD_MESSAGE_TYPE = 'radiology-expertly:dicom-preload-progress';
function shouldTrackDicomPreloadProgress() {
  const searchParams = new URLSearchParams(window.location.search);
  const preloadAllImages = searchParams.get('preloadAllImages');
  const hasStudyParams =
    searchParams.has('StudyInstanceUID') || searchParams.has('StudyInstanceUIDs');

  return preloadAllImages !== '0' && hasStudyParams;
}

function DicomPreloadProgressBridge({ servicesManager }) {
  useEffect(() => {
    const shouldPostProgress = window.parent !== window && shouldTrackDicomPreloadProgress();
    const studyPrefetcherService = servicesManager.services.studyPrefetcherService;

    if (!shouldPostProgress || !studyPrefetcherService?.getAggregateLoadingProgress) {
      return;
    }

    let hasNoSeries = false;

    const publishProgress = () => {
      const aggregateProgress = studyPrefetcherService.getAggregateLoadingProgress();
      // With no series there is nothing to prefetch, and the prefetcher never reports
      // complete for zero images; report it done so the host does not wait forever.
      const progress =
        hasNoSeries && aggregateProgress.totalImages === 0
          ? { ...aggregateProgress, progress: 1, isComplete: true }
          : aggregateProgress;

      window.parent.postMessage({ type: DICOM_PRELOAD_MESSAGE_TYPE, ...progress }, '*');
    };

    publishProgress();

    const handleStudyWithoutSeries = () => {
      hasNoSeries = true;
      publishProgress();
    };
    window.addEventListener(DICOM_STUDY_WITHOUT_SERIES_EVENT, handleStudyWithoutSeries);

    const subscriptions = [
      studyPrefetcherService.subscribe(
        studyPrefetcherService.EVENTS.SERVICE_STARTED,
        publishProgress
      ),
      studyPrefetcherService.subscribe(
        studyPrefetcherService.EVENTS.DISPLAYSET_LOAD_PROGRESS,
        publishProgress
      ),
      studyPrefetcherService.subscribe(
        studyPrefetcherService.EVENTS.DISPLAYSET_LOAD_COMPLETE,
        publishProgress
      ),
    ];

    return () => {
      window.removeEventListener(DICOM_STUDY_WITHOUT_SERIES_EVENT, handleStudyWithoutSeries);
      subscriptions.forEach(subscription => subscription.unsubscribe());
    };
  }, [servicesManager]);

  return null;
}

function App({
  config = {
    /**
     * Relative route from domain root that OHIF instance is installed at.
     * For example:
     *
     * Hosted at: https://ohif.org/where-i-host-the/viewer/
     * Value: `/where-i-host-the/viewer/`
     * */
    routerBasename: '/',
    /**
     *
     */
    showLoadingIndicator: true,
    showStudyList: true,
    oidc: [],
    extensions: [],
  },
  defaultExtensions = [],
  defaultModes = [],
}) {
  const [init, setInit] = useState(null);
  useEffect(() => {
    const run = async () => {
      appInit(config, defaultExtensions, defaultModes)
        .then(setInit)
        .catch(error => failBoot(BOOT_ERROR_COPY.appStart, error));
    };

    run();
  }, []);

  useEffect(() => {
    if (!init) {
      return;
    }

    if (urlOpensStudy()) {
      setBootMessage('Loading case…');
    }

    // A study route keeps the boot screen up until its images arrive. Any other page
    // (study list, not found, ...) is ready as soon as it has rendered. The timeout
    // runs after the first commit, by which time a study route has mounted.
    const timeoutId = window.setTimeout(() => {
      if (!hasStudyRouteMounted()) {
        markBootReady();
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [init]);

  if (!init) {
    return null;
  }

  // Set above for named export
  commandsManager = init.commandsManager;
  extensionManager = init.extensionManager;
  servicesManager = init.servicesManager;
  serviceProvidersManager = init.serviceProvidersManager;
  hotkeysManager = init.hotkeysManager;

  // Set appConfig
  const appConfigState = init.appConfig;
  const { routerBasename, modes, dataSources, oidc, showStudyList } = appConfigState;

  // get the maximum 3D texture size
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');

  if (gl) {
    const max3DTextureSize = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE);
    appConfigState.max3DTextureSize = max3DTextureSize;
  }

  const {
    uiDialogService,
    uiModalService,
    uiViewportDialogService,
    viewportGridService,
    cineService,
    userAuthenticationService,
    uiNotificationService,
    customizationService,
  } = servicesManager.services;

  const providers: any[] = [
    [AppConfigProvider, { value: appConfigState }],
    [UserAuthenticationProvider, { service: userAuthenticationService }],
    [I18nextProvider, { i18n }],
    [ThemeWrapperNext],
    [SystemContextProvider, { commandsManager, extensionManager, hotkeysManager, servicesManager }],
    [ViewportRefsProvider],
    [ViewportGridProvider, { service: viewportGridService }],
    [ViewportDialogProvider, { service: uiViewportDialogService }],
    [CineProvider, { service: cineService }],
    [NotificationProvider, { service: uiNotificationService }],
    [TooltipProvider],
    [DialogProvider, { service: uiDialogService, dialog: ManagedDialog }],
    [ModalProvider, { service: uiModalService, modal: ModalNext }],
    [ShepherdJourneyProvider],
  ];

  // Loop through and register each of the service providers registered with the ServiceProvidersManager.
  const providersFromManager = Object.entries(serviceProvidersManager.providers);
  if (providersFromManager.length > 0) {
    providersFromManager.forEach(([serviceName, provider]) => {
      providers.push([
        provider as React.ComponentType<any>,
        { service: servicesManager.services[serviceName] },
      ]);
    });
  }

  const CombinedProviders = ({ children }) => Compose({ components: providers, children });

  let authRoutes = null;

  // Should there be a generic call to init on the extension manager?
  customizationService.init(extensionManager);

  // Use config to create routes
  const appRoutes = createRoutes({
    modes,
    dataSources,
    extensionManager,
    servicesManager,
    commandsManager,
    hotkeysManager,
    routerBasename,
    showStudyList,
  });

  if (oidc) {
    authRoutes = (
      <OpenIdConnectRoutes
        oidc={oidc}
        routerBasename={routerBasename}
        userAuthenticationService={userAuthenticationService}
      />
    );
  }

  return (
    <CombinedProviders>
      <DicomPreloadProgressBridge servicesManager={servicesManager} />
      <BrowserRouter
        basename={routerBasename}
        future={routerFutureFlags}
      >
        {authRoutes}
        {appRoutes}
      </BrowserRouter>
    </CombinedProviders>
  );
}

App.propTypes = {
  config: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({
      routerBasename: PropTypes.string,
      oidc: PropTypes.array,
      whiteLabeling: PropTypes.object,
      extensions: PropTypes.array,
      showLoadingIndicator: PropTypes.bool,
      showStudyList: PropTypes.bool,
      modes: PropTypes.array,
      dataSources: PropTypes.array,
    }),
  ]),
  /* Extensions that are "bundled" or "baked-in" to the application.
   * These would be provided at build time as part of they entry point. */
  defaultExtensions: PropTypes.array,
  /* Modes that are "bundled" or "baked-in" to the application.
   * These would be provided at build time as part of they entry point. */
  defaultModes: PropTypes.array,
};

export default App;

export { commandsManager, extensionManager, servicesManager };
