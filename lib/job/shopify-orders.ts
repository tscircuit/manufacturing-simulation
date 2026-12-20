/**
 * The integrated-motor line ships Shopify orders, one box per order. Each
 * order holds 1, 2 or 3 motors, and every box gets its own printed TPU insert
 * sized for that count, a booklet, a box label and its own FedEx label.
 */
export type EnclosureColor = "black" | "gray"

export interface ShopifyOrder {
  /** As Shopify shows it, e.g. "#1041". */
  orderNumber: string
  motorCount: 1 | 2 | 3
  /** Black HT-PLA Pro or gray PPS-CF10 enclosure. */
  color: EnclosureColor
}

/** A day's queue: 8 orders, 12 motors. */
export const SHIFT_ORDERS: ShopifyOrder[] = [
  { orderNumber: "#1041", motorCount: 1, color: "black" },
  { orderNumber: "#1042", motorCount: 1, color: "gray" },
  { orderNumber: "#1043", motorCount: 2, color: "black" },
  { orderNumber: "#1044", motorCount: 1, color: "black" },
  { orderNumber: "#1045", motorCount: 3, color: "gray" },
  { orderNumber: "#1046", motorCount: 1, color: "black" },
  { orderNumber: "#1047", motorCount: 2, color: "black" },
  { orderNumber: "#1048", motorCount: 1, color: "gray" },
]

export const SHIFT_MOTOR_COUNT = SHIFT_ORDERS.reduce(
  (total, order) => total + order.motorCount,
  0,
)

/** Where a unit sits in the order queue. Units are numbered through the orders in turn. */
export interface UnitInOrder {
  orderIndex: number
  order: ShopifyOrder
  /** 0 for the first motor of its order. */
  positionInOrder: number
  isFirstInOrder: boolean
  isLastInOrder: boolean
  /** Unit index of the order's first motor. */
  firstUnitIndex: number
}

export function getUnitInOrder(unitIndex: number): UnitInOrder {
  if (!Number.isInteger(unitIndex) || unitIndex < 0) {
    throw new Error(`Unit ${unitIndex + 1} isn't in any order`)
  }
  let firstUnitIndex = 0
  for (const [orderIndex, order] of SHIFT_ORDERS.entries()) {
    if (unitIndex < firstUnitIndex + order.motorCount) {
      const positionInOrder = unitIndex - firstUnitIndex
      return {
        orderIndex,
        order,
        positionInOrder,
        isFirstInOrder: positionInOrder === 0,
        isLastInOrder: positionInOrder === order.motorCount - 1,
        firstUnitIndex,
      }
    }
    firstUnitIndex += order.motorCount
  }
  throw new Error(`Unit ${unitIndex + 1} isn't in any order`)
}

/** "#1045 (3 motors)". */
export function describeOrder(order: ShopifyOrder): string {
  return `${order.orderNumber} (${order.motorCount} motor${order.motorCount === 1 ? "" : "s"})`
}
