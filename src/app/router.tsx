import type { RouterHistory } from '@tanstack/react-router';
import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { lastCity } from '../components/destination';
import { FirstVisit } from '../components/guide/FirstVisit';
import { isFirstVisit } from '../components/guide/visit';
import { LoginPage } from '../features/account/LoginPage';
import { PasswordPage } from '../features/account/PasswordPage';
import { SignupPage } from '../features/account/SignupPage';
import { login } from '../components/install/login';
import { CitiesPage } from '../features/city/CitiesPage';
import { CityPage } from '../features/city/CityPage';
import { CheckPage } from '../features/check/CheckPage';
import { PrivacyPage } from '../features/legal/PrivacyPage';
import { TermsPage } from '../features/legal/TermsPage';
import { PlacePage } from '../features/place/PlacePage';
import { MyRoutePage } from '../features/route/MyRoutePage';
import { SharedPage } from '../features/route/SharedPage';
import { RoutesPage } from '../features/routes/RoutesPage';
import type { ListSearch } from '../lib/search';
import { parseSearch, stringifySearch, validateSearch } from '../lib/search';
import { AppShell } from './AppShell';
import { ErrorPage } from './ErrorPage';
import { NotFoundPage } from './NotFoundPage';

const rootRoute = createRootRoute({ component: AppShell, validateSearch });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: openLastCity,
  component: StartPage,
});
// Addresses of the site before this one: the end of its login, and the page as a file. What came with
// the login is left out of the address.
const oldLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/callback',
  beforeLoad: openStart,
});
const indexFileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/index.html',
  beforeLoad: openStart,
});
const citiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cities',
  component: CitiesPage,
});
const cityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city',
  component: CityPage,
});
const placeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/place/$placeId',
  component: PlacePage,
});

const myRouteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/my-route',
  component: MyRoutePage,
});
const sharedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/shared',
  component: SharedPage,
});
const checkRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/check',
  component: CheckPage,
});
const routesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/routes',
  component: RoutesPage,
});
const savedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/city/$city/saved',
  beforeLoad: openTrip,
});
const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy',
  component: PrivacyPage,
});
const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/terms',
  component: TermsPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: openWithoutLogin,
  component: LoginPage,
});
const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  beforeLoad: openWithoutLogin,
  component: SignupPage,
});
const passwordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/password',
  beforeLoad: openWithoutLogin,
  component: PasswordPage,
});

/** While the login is switched off, its addresses lead to the start. */
function openWithoutLogin() {
  if (!login.isAvailable()) openStart();
}

function StartPage() {
  return (
    <>
      <CitiesPage />
      <FirstVisit way="start" />
    </>
  );
}

// Apart from the routes: a redirect knows all of them, so its type inside of one would be circular.
/** A first visit has none: it starts with the question where to go. */
function openLastCity({ search }: { search: ListSearch }) {
  const city = lastCity();
  if (!city || isFirstVisit()) return;
  throw redirect({
    to: '/city/$city',
    params: { city },
    search,
    replace: true,
  });
}

/** What was saved is kept with the trip. */
function openTrip({ params, search }: { params: { city: string }; search: ListSearch }): never {
  throw redirect({ to: '/city/$city/my-route', params, search, replace: true });
}

function openStart(): never {
  throw redirect({ to: '/', replace: true });
}

const routeTree = rootRoute.addChildren([
  indexRoute,
  oldLoginRoute,
  indexFileRoute,
  citiesRoute,
  cityRoute,
  placeRoute,
  myRouteRoute,
  sharedRoute,
  checkRoute,
  routesRoute,
  savedRoute,
  privacyRoute,
  termsRoute,
  loginRoute,
  signupRoute,
  passwordRoute,
]);

export const createAppRouter = (history?: RouterHistory) =>
  createRouter({
    routeTree,
    history,
    parseSearch,
    stringifySearch,
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: ErrorPage,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
