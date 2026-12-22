import { useEffect, useState } from 'react';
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

  // Heartbeat passivo: se houver sessão ativa do portal, atividade no site institucional evita auto-logout por inatividade.
  useEffect(() => {
    const ACTIVITY_KEY = 'walco_portal_last_activity_at';
    let lastWrite = 0;
    const touch = () => {
      const now = Date.now();
      if (now - lastWrite < 5000) return;
      try {
        if (!window.localStorage.getItem(ACTIVITY_KEY)) return;
        lastWrite = now;
        window.localStorage.setItem(ACTIVITY_KEY, String(now));
      } catch {
        // ignora restrições de storage
      }
    };
    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('keydown', touch, { passive: true });
    window.addEventListener('scroll', touch, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      window.removeEventListener('scroll', touch);
    };
  }, []);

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
