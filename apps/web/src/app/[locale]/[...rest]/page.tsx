import { notFound } from "next/navigation";

// Nieznane ścieżki w obrębie języka trafiają do zlokalizowanej strony 404.
export default function CatchAll() {
  notFound();
}
