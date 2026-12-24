import { lazy, Suspense, type ReactNode } from "react";
import { Route, Routes } from "react-router";
import { GuestHome } from "./guest/GuestHome";
import { Home } from "./Home";
import { AppHost } from "./AppHost";
import { NotFound } from "./NotFound";
import { PanelErrorBoundary } from "./PanelErrorBoundary";

// Public NFC tags (#/t/<id>?k=<key>): public build only, and only when the
// build has a gateway (VITE_NFC_GATEWAY). Both are build-time literals, so
// otherwise the route and its chunk are not in the bundle at all.
const NfcRunnerRoute =
  import.meta.env.COMMONS_TARGET === "public" && import.meta.env.VITE_NFC_GATEWAY
    ? lazy(() => import("./nfc/NfcRunnerRoute"))
    : null;

// The private homepage (the hand/ folder): private build only, behind the same
// kind of build-time literal, so the public bundle has neither page nor chunk.
// The public site's `/` is guest/ (GuestHome).
const HandHome = import.meta.env.COMMONS_TARGET === "private" ? lazy(() => import("./hand/HandHome")) : null;
const AllPage = import.meta.env.COMMONS_TARGET === "private" ? lazy(() => import("./hand/AllPage")) : null;

/** A lazy page. A chunk that is gone (a new deploy) offers Retry, which reloads the site. */
function LazyPage({ children }: { children: ReactNode }) {
  return (
    <PanelErrorBoundary onReset={() => window.location.reload()}>
      <Suspense fallback={null}>{children}</Suspense>
    </PanelErrorBoundary>
  );
}

/**
 * `/tab/<id>`: the private site's tabs. The public site has one page, so its old tab links show that.
 * Not a redirect: it would race the one that takes `?profile=` out of the URL (ProfileProvider).
 */
const tabs = import.meta.env.COMMONS_TARGET === "private" ? <Home ownRoot /> : <GuestHome />;

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          HandHome ? (
            <LazyPage>
              <HandHome />
            </LazyPage>
          ) : (
            <GuestHome />
          )
        }
      />
      {AllPage && (
        <Route
          path="/all"
          element={
            <LazyPage>
              <AllPage />
            </LazyPage>
          }
        />
      )}
      <Route path="/tab/:tabId" element={tabs} />
      <Route path="/tab/:tabId/:sub" element={tabs} />
      <Route path="/apps/:id" element={<AppHost />} />
      {NfcRunnerRoute && (
        <Route
          path="/t/:tagId"
          element={
            <Suspense fallback={null}>
              <NfcRunnerRoute />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
