import { useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { PillarsBar } from './components/PillarsBar';
import { ServicesSection } from './components/ServicesSection';
import { TechHighlightSection } from './components/TechHighlightSection';
import { MethodologySection } from './components/MethodologySection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';

export function App() {
  const [selectedService, setSelectedService] = useState<string>('');

  return (
    <div className="min-h-screen bg-white text-walco-graphite-900">
      <Navbar />
      <main>
        <Hero />
        <PillarsBar />
        <ServicesSection onSelectService={setSelectedService} />
        <TechHighlightSection onSelectService={setSelectedService} />
        <MethodologySection />
        <ContactSection selectedService={selectedService} />
      </main>
      <Footer />
    </div>
  );
}

export default App;
