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

  const descriptionParts = splitInformationDescription(description)

  return (
    <Typography className={styles.informationDescription}>
      {descriptionParts.map((descriptionPart, partIndex) => {
        if (partIndex % 3 === 1) {
          const linkUrl = descriptionParts[partIndex + 1]

          return (
            <Link key={partIndex} href={linkUrl} target="_blank" rel="noreferrer noopener">
              {descriptionPart}
            </Link>
          )
        }

        return partIndex % 3 === 0 ? descriptionPart : null
      })}
    </Typography>
  )
}

export default InformationDescription
