import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** One row per listing per civil day. Public detail increments count. */
@Entity('listing_views')
@Index(['listingId', 'day'], { unique: true })
export class ListingViewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'listing_id', type: 'uuid' })
  listingId: string;

  @Column({ type: 'date' })
  day: string;

  @Column({ type: 'int', default: 0 })
  count: number;
}
