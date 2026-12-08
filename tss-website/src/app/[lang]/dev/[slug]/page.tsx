import { projectRoute } from "@/components/projects/island-routes";

const route = projectRoute("dev");
export const generateMetadata = route.generateMetadata;
export default route.Page;
