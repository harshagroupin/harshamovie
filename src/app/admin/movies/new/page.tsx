"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTransition } from "@/components/shared/page-transition";
import { ImageUpload } from "@/components/ui/image-upload";
import { createMovie } from "@/actions/movies";
import { slugify } from "@/lib/utils";
import { GENRES, LANGUAGES, RATINGS, FORMATS, APP_NAME, BUSINESS } from "@/lib/constants";
import { toast } from "sonner";

export default function AddMoviePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    poster_url: "",
    banner_url: "",
    trailer_url: "",
    duration: "135",
    language: "Hindi",
    rating: "UA",
    movie_format: "2D",
    starcast: "",
    director: "",
    release_date: new Date().toISOString().split("T")[0],
    is_featured: false,
    is_active: true,
    genre: [] as string[],
  });

  const updateField = (field: string, value: unknown) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const toggleGenre = (g: string) => {
    setForm((prev) => ({
      ...prev,
      genre: prev.genre.includes(g)
        ? prev.genre.filter((x) => x !== g)
        : [...prev.genre, g],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    setLoading(true);

    try {
      await createMovie({
        ...form,
        slug: slugify(form.title),
        duration: parseInt(form.duration) || 120,
      });
      toast.success("Movie created & submitted for instant search indexing!");
      router.push("/admin/movies");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create movie");
    }
    setLoading(false);
  };

  const previewSlug = slugify(form.title || "movie-name");

  return (
    <PageTransition>
      <div className="max-w-3xl">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-muted hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Movies
        </button>

        <h1 className="font-display text-2xl font-bold mb-6">Add New Movie</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="bg-surface border-border">
            <CardHeader>
              <CardTitle className="text-base">Basic Info &amp; Cast (SEO / AEO)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 md:col-span-2">
                  <Label>Movie Title *</Label>
                  <Input
                    value={form.title}
                    onChange={(e) => updateField("title", e.target.value)}
                    placeholder="e.g. Border 2"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Synopsis / Description</Label>
                  <Textarea
                    value={form.description}
                    onChange={(e) => updateField("description", e.target.value)}
                    placeholder="Full movie story & highlights for viewers and Google Search..."
                    rows={4}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Starcast (comma-separated)</Label>
                  <Input
                    value={form.starcast}
                    onChange={(e) => updateField("starcast", e.target.value)}
                    placeholder="Actor 1, Actor 2, Actor 3"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Director</Label>
                  <Input
                    value={form.director}
                    onChange={(e) => updateField("director", e.target.value)}
                    placeholder="Director name"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Duration (minutes)</Label>
                  <Input
                    type="number"
                    value={form.duration}
                    onChange={(e) => updateField("duration", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Release Date</Label>
                  <Input
                    type="date"
                    value={form.release_date}
                    onChange={(e) => updateField("release_date", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Language</Label>
                  <Select value={form.language} onValueChange={(v) => updateField("language", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((l) => (
                        <SelectItem key={l} value={l}>{l}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Format</Label>
                  <Select value={form.movie_format} onValueChange={(v) => updateField("movie_format", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FORMATS.map((f) => (
                        <SelectItem key={f} value={f}>{f}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Censor Rating</Label>
                  <Select value={form.rating} onValueChange={(v) => updateField("rating", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {RATINGS.map((r) => (
                        <SelectItem key={r} value={r}>{r}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Genres</Label>
                <div className="flex flex-wrap gap-2">
                  {GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGenre(g)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        form.genre.includes(g)
                          ? "bg-accent/20 border-accent text-accent"
                          : "bg-surface-light border-border text-muted hover:text-foreground"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Live Google Search SEO Preview */}
          <Card className="bg-surface border-border">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#16A34A]" />
                Live Google Search &amp; AI Preview (Auto-Indexed via IndexNow)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="p-4 rounded-xl bg-[#FAFAFB] border border-[#E6E7EC] space-y-1">
                <p className="text-xs text-[#15803D] font-mono">
                  https://harshamovies.com/movie/{previewSlug}
                </p>
                <p className="text-base font-bold text-[#1a0dab]">
                  {form.title || "Movie Title"} ({form.language}) Tickets &amp; Showtimes in {BUSINESS.city} | {APP_NAME}
                </p>
                <p className="text-xs text-[#4d5156] leading-relaxed">
                  Book {form.title || "Movie Title"} ({form.language}, {form.movie_format}) movie tickets online at {APP_NAME}, {BUSINESS.city}.
                  {form.starcast ? ` Starring ${form.starcast}.` : ""} Live seat selection, Dolby Atmos &amp; instant QR entry.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-surface border-border">
            <CardHeader><CardTitle className="text-base">Media</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label>Poster Image</Label>
                  <ImageUpload
                    value={form.poster_url}
                    onChange={(url) => updateField("poster_url", url)}
                    label="Upload Poster"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Banner Image</Label>
                  <ImageUpload
                    value={form.banner_url}
                    onChange={(url) => updateField("banner_url", url)}
                    label="Upload Banner"
                  />
                </div>
              </div>
              <div className="space-y-2 mt-4">
                <Label>Trailer URL (YouTube)</Label>
                <Input
                  value={form.trailer_url}
                  onChange={(e) => updateField("trailer_url", e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-surface border-border">
            <CardHeader><CardTitle className="text-base">Settings</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Active</p>
                  <p className="text-xs text-muted">Show this movie on the public site &amp; sitemap</p>
                </div>
                <Switch checked={form.is_active} onCheckedChange={(v) => updateField("is_active", v)} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Featured</p>
                  <p className="text-xs text-muted">Highlight in the hero spotlight</p>
                </div>
                <Switch checked={form.is_featured} onCheckedChange={(v) => updateField("is_featured", v)} />
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button type="submit" size="lg" className="rounded-xl bg-[#D91E36] hover:bg-[#B5152A] text-white" disabled={loading}>
              {loading ? "Publishing..." : "Publish Movie & Notify Search Engines"}
            </Button>
            <Button type="button" variant="outline" size="lg" className="rounded-xl" onClick={() => router.back()}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </PageTransition>
  );
}
