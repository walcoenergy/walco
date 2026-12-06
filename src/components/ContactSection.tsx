import { EngineeringBlueprintCarousel } from './EngineeringBlueprintCarousel';
import { ProjectQuoteForm } from './ProjectQuoteForm';

interface ContactSectionProps {
  selectedService: string;
}

export function ContactSection({ selectedService }: ContactSectionProps) {
  return (
    <section id="contato" className="bg-white py-10 sm:py-11">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section header: sits above both columns so card and form start at the same height */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="h-[3px] w-8 rounded-full bg-walco-green-500" />
            <span className="text-xs font-bold tracking-[0.2em] text-walco-green-600 uppercase">
              Orçamento Técnico
            </span>
          </div>

          <h2 className="mt-3 text-3xl font-bold tracking-tight text-walco-navy-900 sm:text-4xl">
            Solicite um orçamento para o seu projeto ou execução de serviços
          </h2>

          <p className="mt-3 text-base leading-relaxed text-walco-graphite-600">
            Precisa de um projeto elétrico, execução de instalações, laudo técnico ou energia solar
            & BESS? Descreva sua demanda: nossa equipe analisa o escopo técnico para apresentar a
            solução mais segura e eficiente.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-12">
          {/* Form: first on mobile/tablet, right column on desktop */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="h-full rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-walco-navy-900/5 sm:p-9">
              <ProjectQuoteForm origin="site" selectedService={selectedService} />
            </div>
          </div>

          {/* Blueprint carousel: below the form on mobile/tablet, left column on desktop */}
          <div className="order-2 lg:order-1 lg:col-span-5">
            <EngineeringBlueprintCarousel />
          </div>
        </div>
      </div>
    </section>
  );
}
