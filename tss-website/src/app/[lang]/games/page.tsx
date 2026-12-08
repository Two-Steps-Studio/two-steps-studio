import { islandRoute } from "@/components/projects/island-routes";

const route = islandRoute("games");
export const generateMetadata = route.generateMetadata;
export default route.Page;
