import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("community");

export default function Page({ params }: PageProps<"/[locale]/community">) {
  return <ModulePlaceholderPage id="community" params={params} />;
}
