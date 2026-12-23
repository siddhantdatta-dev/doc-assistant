import { fail, handleError } from "@/lib/server/http";
import { deleteLecture } from "@/lib/server/store";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const removed = await deleteLecture(id);
    return removed ? new Response(null, { status: 204 }) : fail("Lecture not found.", 404);
  } catch (error) {
    return handleError(error);
  }
}
