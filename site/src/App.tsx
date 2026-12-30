import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';

const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const ArchitecturePage = lazy(() => import('./pages/Architecture').then((m) => ({ default: m.ArchitecturePage })));
const FeaturesPage = lazy(() => import('./pages/Features').then((m) => ({ default: m.FeaturesPage })));
const FAQPage = lazy(() => import('./pages/FAQ').then((m) => ({ default: m.FAQPage })));
const DocsPage = lazy(() => import('./pages/Docs').then((m) => ({ default: m.DocsPage })));
const DownloadPage = lazy(() => import('./pages/Download').then((m) => ({ default: m.DownloadPage })));
const AboutPage = lazy(() => import('./pages/About').then((m) => ({ default: m.AboutPage })));
const RoadmapPage = lazy(() => import('./pages/Roadmap').then((m) => ({ default: m.RoadmapPage })));
const PricingPage = lazy(() => import('./pages/Pricing').then((m) => ({ default: m.PricingPage })));

function PageLoading() {
  return (
    <div className="container-site py-28 text-center text-sm text-muted" role="status">
      Loading page…
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="architecture" element={<ArchitecturePage />} />
          <Route path="features" element={<FeaturesPage />} />
          <Route path="faq" element={<FAQPage />} />
          <Route path="docs" element={<DocsPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="download" element={<DownloadPage />} />
          <Route path="roadmap" element={<RoadmapPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <section className="container-site py-28 text-center">
      <p className="kicker">404 · Page not found</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-text">
        That GateLoom page isn’t here.
      </h1>
      <p className="mx-auto mt-3 max-w-md text-muted">
        Use the navigation bar or return to the overview to keep exploring.
      </p>
      <Link className="btn btn-primary mt-8" to="/">
        Go to the home page
      </Link>
    </section>
  );
}
