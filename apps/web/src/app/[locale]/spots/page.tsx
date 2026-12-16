import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("spots");

export default function Page({ params }: PageProps<"/[locale]/spots">) {
  return <ModulePlaceholderPage id="spots" params={params} />;
}
