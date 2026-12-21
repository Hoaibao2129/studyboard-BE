export enum ActivityType {
  BoardCreated = 'board.created',
  CardCreated = 'card.created',
  /** data: { from, to } */
  CardMoved = 'card.moved',
  CardCompleted = 'card.completed',
  CardDeleted = 'card.deleted',
  ChecklistCompleted = 'checklist.completed',
  ChecklistReopened = 'checklist.reopened',
  NoteAdded = 'note.added',
}
