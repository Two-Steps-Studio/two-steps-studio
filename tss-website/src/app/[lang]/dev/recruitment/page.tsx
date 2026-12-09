"use client";

import { FormPrivacyNote } from "@/components/legal/FormPrivacyNote";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Send, Loader2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { SectionHero } from "@/components/projects/SectionHero";

export default function RecruitmentPage() {
  const { t } = useLanguage();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    discord: "",
    position: "",
    experience: "",
    motivation: "",
    portfolio: ""
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/dev/recruitment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error("Failed to submit application");
      }

      toast.success(t.devRecruitmentPage.submitSuccess);
      setFormData({
        name: "",
        email: "",
        discord: "",
        position: "",
        experience: "",
        motivation: "",
        portfolio: ""
      });
    } catch (error) {
      toast.error(t.devRecruitmentPage.submitError);
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  return (
      <div className="container mx-auto max-w-7xl">
        <SectionHero island="dev" islandName={t.islandPage.dev.title} title={t.devRecruitmentPage.title} className="mb-10" />

        <IslandSubnav island="dev" label={t.islandPage.sections} items={[
          { name: t.devRecruitmentPage.navAbout, href: "/dev/about" },
        ]} />

        <p className="text-center text-[var(--text)] font-[family-name:var(--font-outfit)] text-lg max-w-2xl mx-auto">
          {t.devRecruitmentPage.introText}
        </p>

        <Card className="max-w-2xl mx-auto p-6  bg-[var(--card-bg)]">
          <CardHeader>
            <CardTitle className="text-2xl">{t.devRecruitmentPage.formTitle}</CardTitle>
            <CardDescription>
              {t.devRecruitmentPage.formDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="name">{t.devRecruitmentPage.fullName}</Label>
                <Input
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  placeholder="John Doe"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  placeholder={t.auth.emailPlaceholder}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="discord">{t.devRecruitmentPage.discordUsername}</Label>
                <Input
                  id="discord"
                  name="discord"
                  value={formData.discord}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  placeholder="john_example"
                />
              </div>

              <div className="space-y-2 ">
                <Label htmlFor="position">{t.devRecruitmentPage.position}</Label>
                <Input
                  id="position"
                  name="position"
                  value={formData.position}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  placeholder={t.devRecruitmentPage.positionPlaceholder}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="experience">{t.devRecruitmentPage.experience}</Label>
                <Textarea
                  id="experience"
                  name="experience"
                  value={formData.experience}
                  onChange={handleChange}
                  required
                  maxLength={1000}
                  placeholder={t.devRecruitmentPage.experiencePlaceholder}
                  rows={4}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="motivation">{t.devRecruitmentPage.motivation}</Label>
                <Textarea
                  id="motivation"
                  name="motivation"
                  value={formData.motivation}
                  onChange={handleChange}
                  required
                  maxLength={1000}
                  placeholder={t.devRecruitmentPage.motivationPlaceholder}
                  rows={4}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="portfolio">{t.devRecruitmentPage.portfolio}</Label>
                <Input
                  id="portfolio"
                  name="portfolio"
                  value={formData.portfolio}
                  onChange={handleChange}
                  maxLength={200}
                  placeholder={t.devRecruitmentPage.portfolioPlaceholder}
                />
              </div>
  
              <Button type="submit" className="w-full cursor-pointer" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t.devRecruitmentPage.submitting}
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-4 w-4" />
                    {t.devRecruitmentPage.submit}
                  </>
                )}
              </Button>
              <FormPrivacyNote />
            </form>
          </CardContent>
        </Card>
      </div>
  );
}