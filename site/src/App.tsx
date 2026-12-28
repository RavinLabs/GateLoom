import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { ArchitecturePage } from './pages/Architecture';
import { FeaturesPage } from './pages/Features';
import { FAQPage } from './pages/FAQ';
import { DocsPage } from './pages/Docs';
import { DownloadPage } from './pages/Download';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="architecture" element={<ArchitecturePage />} />
        <Route path="features" element={<FeaturesPage />} />
        <Route path="faq" element={<FAQPage />} />
        <Route path="docs" element={<DocsPage />} />
        <Route path="download" element={<DownloadPage />} />
      </Route>
    </Routes>
  );
}
