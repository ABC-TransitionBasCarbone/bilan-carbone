import { Link, Typography } from '@mui/material'
import styles from '../SurveyCompletion.module.css'

export const splitInformationDescription = (description: string): string[] =>
  description.split(/\[([^\]]+)\]\((https?:\/\/[^()\s]+)\)/gi)

interface Props {
  description: string
}

const InformationDescription = ({ description }: Props) => {
  if (!description) {
    return null
  }

  return (
    <Typography className={styles.informationDescription}>
      {splitInformationDescription(description).map((part, index, parts) =>
        index % 3 === 1 ? (
          <Link key={index} href={parts[index + 1]} target="_blank" rel="noreferrer noopener">
            {part}
          </Link>
        ) : index % 3 === 0 ? (
          part
        ) : null,
      )}
    </Typography>
  )
}

export default InformationDescription
