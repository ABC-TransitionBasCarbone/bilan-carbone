import { PieArcLabel, PieArcLabelProps } from '@mui/x-charts/PieChart'

const PieArcLabelWithColor = (props: PieArcLabelProps) => <PieArcLabel {...props} data-sector-color={props.color} />

export default PieArcLabelWithColor
