import { ModulePlaceholderPage, placeholderMetadata } from "@/modules/shared/module-placeholder";

export const generateMetadata = placeholderMetadata("techlab");

export default function Page({ params }: PageProps<"/[locale]/techlab">) {
  return <ModulePlaceholderPage id="techlab" params={params} />;
}
