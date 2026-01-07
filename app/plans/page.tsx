"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function PlansAliasPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/plany");
  }, [router]);

  return null;
}
