import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("builds");

export default function Page({ params }: PageProps<"/[locale]/builds">) {
  return <ModulePlaceholderPage id="builds" params={params} />;
}
