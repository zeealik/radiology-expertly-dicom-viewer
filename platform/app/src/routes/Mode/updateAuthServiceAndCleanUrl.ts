const DICOM_ACCESS_TOKEN_STORAGE_KEY = 'ohif.dicomAccessToken';

/**
 * This frame's own token. A review page opens one viewer iframe per study, and
 * they all share the tab's sessionStorage while each token covers one study
 * only. Reading storage on a later render would pick up whichever study opened
 * last, and every request of this one would then be refused.
 */
let frameToken: string | null = null;

/** Stored per launch, so a reload finds the token of the studies it shows. */
function tokenStorageKey(): string {
  const studies = new URLSearchParams(window.location.search).getAll('StudyInstanceUIDs');
  return `${DICOM_ACCESS_TOKEN_STORAGE_KEY}:${studies.join(',')}`;
}

export function setAuthorizationToken(token: string, userAuthenticationService: any): void {
  if (!token) {
    return;
  }

  // if a token is passed in, set the userAuthenticationService to use it
  // for the Authorization header for all requests
  userAuthenticationService.setServiceImplementation({
    getAuthorizationHeader: () => ({
      Authorization: 'Bearer ' + token,
    }),
  });
}

export function getStoredDicomAccessToken(): string | null {
  if (frameToken) {
    return frameToken;
  }
  try {
    return window.sessionStorage.getItem(tokenStorageKey());
  } catch {
    return null;
  }
}

export function restoreStoredDicomAccessToken(userAuthenticationService: any): void {
  const token = getStoredDicomAccessToken();
  if (token) {
    setAuthorizationToken(token, userAuthenticationService);
  }
}

/**
 * Updates the user authentication service with the provided token and cleans the token from the URL.
 * @param token - The token to set in the user authentication service.
 * @param location - The location object from the router.
 * @param userAuthenticationService - The user authentication service instance.
 */
export function updateAuthServiceAndCleanUrl(
  token: string,
  location: any,
  userAuthenticationService: any
): void {
  if (!token) {
    return;
  }

  frameToken = token;
  try {
    window.sessionStorage.setItem(tokenStorageKey(), token);
  } catch {
    // The in-memory auth service still works when sessionStorage is unavailable.
  }

  setAuthorizationToken(token, userAuthenticationService);

  // Create a URL object with the current location
  const urlObj = new URL(window.location.origin + window.location.pathname + location.search);

  // Remove the token from the URL object
  urlObj.searchParams.delete('token');
  const cleanUrl = urlObj.toString();

  // Update the browser's history without the token
  if (window.history && window.history.replaceState) {
    window.history.replaceState(null, '', cleanUrl);
  }
}
