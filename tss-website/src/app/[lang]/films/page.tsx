import { islandRoute } from "@/components/projects/island-routes";

const route = islandRoute("films");
export const generateMetadata = route.generateMetadata;
export default route.Page;
