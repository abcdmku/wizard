import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

export interface Deps {
  flights: { reserve(trip: string): { pnr: string }; cancel(pnr: string): void }
  hotels: { reserve(trip: string): { booking: string }; cancel(booking: string): void }
  cars: { reserve(trip: string): { rental: string }; cancel(rental: string): void }
  payments: { charge(trip: string, amount: number): { receipt: string } }
}

export const bookTrip = defineWizard(
  {
    name: 'book-trip',
    description:
      'Books a flight, hotel and car. If a booking or payment fails, it cancels reservations in reverse order.',
    context: z.object({ tripId: z.string(), total: z.number().positive() }),
    deps: boundary.trusted<Deps>(),
    // A terminal task failure compensates completed steps in reverse completion order.
    onFailure: 'compensate',
  },
  ({ step, steps }) =>
    steps(
      {
        reserveFlight: step({
          description: 'Reserves the flight and keeps the booking reference for cancellation.',
          run: ({ context, deps }) => deps.flights.reserve(context.tripId),
          // `output` is this step's own result, inferred from `run`.
          compensate: ({ output, deps }) => deps.flights.cancel(output.pnr),
          next: 'reserveHotel',
        }),
        reserveHotel: step({
          description: 'Books the hotel and keeps the booking ID for cancellation.',
          run: ({ context, deps }) => deps.hotels.reserve(context.tripId),
          compensate: ({ output, deps }) => deps.hotels.cancel(output.booking),
          next: 'reserveCar',
        }),
        reserveCar: step({
          description: 'Reserves the car and keeps the rental ID for cancellation.',
          run: ({ context, deps }) => deps.cars.reserve(context.tripId),
          compensate: ({ output, deps }) => deps.cars.cancel(output.rental),
          next: 'charge',
        }),
        // A failed charge has nothing to undo. It triggers the reservations' unwind.
        charge: step({
          description: 'Charges the trip total once all three reservations are in place.',
          run: ({ context, deps }) => deps.payments.charge(context.tripId, context.total),
          next: 'confirmed',
        }),
        confirmed: step({
          description: 'Returns a booking confirmation with the trip ID.',
          run: ({ context }) => `trip ${context.tripId} booked`,
        }),
      },
      { start: 'reserveFlight' },
    ),
)
