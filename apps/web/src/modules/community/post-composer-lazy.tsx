"use client";

import dynamic from "next/dynamic";

/** Formularz posta (walidacja, wysyłka, kompresja) w osobnym pliku: goście i czytający go nie pobierają. */
export const PostComposer = dynamic(() => import("./post-composer").then((m) => m.PostComposer));
