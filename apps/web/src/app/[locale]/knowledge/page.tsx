import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("knowledge");

export default function Page({ params }: PageProps<"/[locale]/knowledge">) {
  return <ModulePlaceholderPage id="knowledge" params={params} />;
}
