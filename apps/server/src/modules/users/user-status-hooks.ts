export const onUserStatusChange = async (
  _userId: string,
  _newStatus: "active" | "inactive" | "locked" | "deleted",
  _previousStatus: string,
  _reason?: string | null
): Promise<void> => {
  /* empty */
};
