import { projectRoute } from "@/components/projects/island-routes";

const route = projectRoute("games");
export const generateMetadata = route.generateMetadata;
export default route.Page;
