import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';

const Home = lazy(() => import('./pages/Home').then((module) => ({ default: module.Home })));
const ArchitecturePage = lazy(() => import('./pages/Architecture').then((module) => ({ default: module.ArchitecturePage })));
const FeaturesPage = lazy(() => import('./pages/Features').then((module) => ({ default: module.FeaturesPage })));
const FAQPage = lazy(() => import('./pages/FAQ').then((module) => ({ default: module.FAQPage })));
const DocsPage = lazy(() => import('./pages/Docs').then((module) => ({ default: module.DocsPage })));
const DownloadPage = lazy(() => import('./pages/Download').then((module) => ({ default: module.DownloadPage })));
const AboutPage = lazy(() => import('./pages/About').then((module) => ({ default: module.AboutPage })));

function PageLoading() {
  return <div className="container py-32 text-center text-muted" role="status">Loading page…</div>;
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
          <Route path="download" element={<DownloadPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <section className="container py-32 text-center">
      <p className="kicker">404 · Page not found</p>
      <h1 className="text-4xl font-bold mt-4 mb-4">That GateLoom page isn’t here.</h1>
      <p className="text-muted mb-8">Use the navigation to get back to the product.</p>
      <a className="btn btn-primary" href="/">Go to the home page</a>
    </section>
  );
}
