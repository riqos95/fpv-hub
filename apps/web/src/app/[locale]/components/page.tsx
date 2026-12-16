import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("components");

export default function Page({ params }: PageProps<"/[locale]/components">) {
  return <ModulePlaceholderPage id="components" params={params} />;
}
