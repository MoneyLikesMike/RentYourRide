import { Repository } from 'typeorm';
import { UserBlockEntity } from '../entities/user-block.entity';

/** True if either user has blocked the other (one row per direction). */
export async function usersBlockedEitherWay(
  blocks: Repository<UserBlockEntity>,
  userIdA: string,
  userIdB: string,
): Promise<boolean> {
  if (!userIdA || !userIdB || userIdA === userIdB) return false;
  const row = await blocks
    .createQueryBuilder('b')
    .where(
      '(b.blocker_user_id = :a AND b.blocked_user_id = :b) OR (b.blocker_user_id = :b AND b.blocked_user_id = :a)',
      { a: userIdA, b: userIdB },
    )
    .getOne();
  return !!row;
}