import { getCategoryColor } from '@/constants/style'
import { PieArcLabelWithColor } from '@abc-transitionbascarbone/common/ui'
import { PieArcLabelProps } from '@mui/x-charts/PieChart'

const MipPieArcLabel = (props: PieArcLabelProps) => (
  <PieArcLabelWithColor
    {...props}
    data-dark-sector={props.color === getCategoryColor('transport') || props.color === getCategoryColor('total')}
  />
)

export default MipPieArcLabel
