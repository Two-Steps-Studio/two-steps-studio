"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useRouter } from "@/lib/locale-navigation";
import { useLanguage } from "@/hooks/use-translation";
import { Palette, Code, Music, Rocket } from "lucide-react";
import { toast } from "sonner";
import Link from "@/components/locale-link";
import { IslandEmpty } from "@/components/projects/IslandEmpty";

interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
}

export default function DevServicesPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchServices() {
      try {
        const res = await fetch("/api/services");
        if (!res.ok) throw new Error("Failed to fetch services");
        const data = await res.json();
        setServices(data);
      } catch (error) {
        console.error("Error fetching services:", error);
        toast.error(t.servicesPage.loadError);
      } finally {
        setLoading(false);
      }
    }
    fetchServices();
  }, []);

  const handleOrder = async (serviceId: string) => {
    try {
      const res = await fetch("/api/stripe/create-service-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId }),
      });
      if (res.status === 401) {
        toast.error(t.servicesPage.loginRequired);
        router.push("/login");
        return;
      }
      const data = await res.json();

      if (data.error) {
        toast.error(data.error);
        return;
      }

      if (data.url) {
        window.location.assign(data.url);
      }
    } catch (error) {
      console.error("Payment error:", error);
      toast.error(t.servicesPage.paymentError);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "graphics": return <Palette className="text-pink-500" size={20} />;
      case "coding": return <Code className="text-blue-500" size={20} />;
      case "discord": return <Rocket className="text-indigo-500" size={20} />;
      case "music": return <Music className="text-purple-500" size={20} />;
      default: return <Rocket className="text-[var(--color-dev)]" size={20} />;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--color-dev)]" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 md:mt-6 max-w-6xl pb-20">
      <div className="mb-12 text-center">
        <h1 className="text-5xl font-black tracking-tight text-[var(--text)] font-[family-name:var(--font-space)] mb-4">
          {t.servicesPage.title}
        </h1>
        <p className="text-xl font-medium text-[var(--text-muted)] font-[family-name:var(--font-outfit)] max-w-2xl mx-auto">
          {t.servicesPage.subtitle}
        </p>
      </div>

      {services.length === 0 && (
        <IslandEmpty island="dev" title={t.servicesPage.emptyTitle} hint={t.servicesPage.emptyHint}>
          <Button asChild size="lg" className="mt-2">
            <Link href="/collaborate">{t.servicesPage.emptyCta}</Link>
          </Button>
        </IslandEmpty>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {services.map((service) => (
          <Card
            key={service.id}
            className="glass rounded-2xl border border-[var(--border-color)] shadow-xl transition-all duration-300 hover:border-[var(--color-dev)]/50 hover:shadow-[var(--color-dev)]/10 group"
          >
            <CardHeader className="p-6 pb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border-color)] group-hover:border-[var(--color-dev)]/30 transition-colors">
                  {getCategoryIcon(service.category)}
                </div>
                <Badge variant="outline" className="border-[var(--border-color)] bg-[var(--surface)] text-[var(--text-muted)]">
                  {service.category}
                </Badge>
              </div>
              <CardTitle className="text-2xl font-bold text-[var(--text)] mb-2">{service.name}</CardTitle>
              <CardDescription className="text-[var(--text-muted)] leading-relaxed">
                {service.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0 flex items-center justify-between">
              <div className="text-2xl font-black text-[var(--text)]">
                {service.price.toFixed(2)} <span className="text-sm font-medium text-[var(--text-muted)]">PLN</span>
              </div>
              <Button
                onClick={() => handleOrder(service.id)}
                className="rounded-2xl bg-[var(--color-dev)] hover:bg-[var(--color-dev)]/80 text-black font-bold px-6"
              >
                {t.servicesPage.order}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
