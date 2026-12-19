import { Button } from "@/components/ui/button";
import { Home, Heart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getHelpline } from "@/lib/site-content";

export default function NotFound() {
  const helpline = getHelpline();
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-lg w-full text-center">
        <Image
          src="/images/aura-logo.webp"
          alt="AURA logo"
          width={64}
          height={64}
          className="mx-auto mb-6 h-16 w-16 rounded-full object-cover"
          priority
        />

        <h1 className="text-7xl font-bold text-muted/60 mb-2">404</h1>
        <h2 className="text-2xl font-semibold mb-3">Page Not Found</h2>
        <p className="text-muted-foreground mb-8">
          The page you&apos;re looking for doesn&apos;t exist. Sometimes we all
          need to find a new path.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/">
            <Button>
              <Home className="w-4 h-4 mr-2" />
              Return Home
            </Button>
          </Link>
          <Link href="/get-help">
            <Button variant="outline">
              <Heart className="w-4 h-4 mr-2" />
              Get Support
            </Button>
          </Link>
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          <strong>Need immediate help?</strong> {helpline.label}:{" "}
          <strong>{helpline.number}</strong>
        </p>
      </div>
    </div>
  );
}
