import { projectRoute } from "@/components/projects/island-routes";

const route = projectRoute("records");
export const generateMetadata = route.generateMetadata;
export default route.Page;
