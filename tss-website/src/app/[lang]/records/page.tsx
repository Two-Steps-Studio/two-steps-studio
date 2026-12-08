import { islandRoute } from "@/components/projects/island-routes";

const route = islandRoute("records");
export const generateMetadata = route.generateMetadata;
export default route.Page;
