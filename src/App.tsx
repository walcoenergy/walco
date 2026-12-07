import { useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { PillarsBar } from './components/PillarsBar';
import { ServicesSection } from './components/ServicesSection';
import { TechHighlightSection } from './components/TechHighlightSection';
import { MethodologySection } from './components/MethodologySection';
import { AboutSection } from './components/AboutSection';
import { FaqSection } from './components/FaqSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { QuickServiceModal } from './components/QuickServiceModal';
import type { QuickAttendanceMode } from './data/quickServices';

export function App() {
  const [selectedService, setSelectedService] = useState<string>('');
  const [quickModalMode, setQuickModalMode] = useState<QuickAttendanceMode | null>(null);

  return (
    <div className="min-h-screen bg-white text-walco-graphite-900">
      <Navbar />
      <main>
        <Hero onOpenQuickModal={(mode) => setQuickModalMode(mode)} />
        <PillarsBar />
        <ServicesSection onSelectService={setSelectedService} />
        <TechHighlightSection onSelectService={setSelectedService} />
        <MethodologySection />
        <AboutSection />
        <FaqSection />
        <ContactSection selectedService={selectedService} />
      </main>
      <Footer />

      <QuickServiceModal
        isOpen={quickModalMode !== null}
        initialMode={quickModalMode ?? 'agendado'}
        onClose={() => setQuickModalMode(null)}
      />
    </div>
  );
}

export default App;
