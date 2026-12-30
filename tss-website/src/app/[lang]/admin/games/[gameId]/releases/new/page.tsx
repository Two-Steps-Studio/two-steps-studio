import { UploadPage } from "@/components/admin/games/UploadPage";

export default async function NewGameVersionPage({ params }: { params: Promise<{ gameId: string }> }) {
  return <UploadPage gameId={Number((await params).gameId)} />;
}
