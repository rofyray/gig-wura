"use client";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { DetailDrawer } from "./primitives";
export function QueueDrawer({
  title,
  back,
  children,
}: {
  title: string;
  back: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <DetailDrawer
      title={title}
      isOpen
      onOpenChange={(open) => {
        if (!open) router.push(back, { scroll: false });
      }}
    >
      {children}
    </DetailDrawer>
  );
}
