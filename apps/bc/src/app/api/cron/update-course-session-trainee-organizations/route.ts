import { checkCronRequest } from '@/app/api/cron/utils'
import { updateCourseSessionTraineeOrganizationStatuses } from '@/services/courseSessionTraineeOrganization'
import { sendCourseTraineeEmails, sendCourseTraineeReport } from '@/services/courseTraineeEmails'
import { NextResponse, type NextRequest } from 'next/server'

export const POST = async (req: NextRequest): Promise<NextResponse> => {
  const error = checkCronRequest(req, 'update-course-session-trainee-organizations')
  if (error) {
    return error
  }

  let result: Awaited<ReturnType<typeof updateCourseSessionTraineeOrganizationStatuses>>
  try {
    result = await updateCourseSessionTraineeOrganizationStatuses()
  } catch (error) {
    console.error('Error in update-course-session-trainee-organizations cron:', error)
    try {
      await sendCourseTraineeReport(null, 'Échec de la mise à jour des formations', [])
    } catch (supportError) {
      console.error('Error notifying support about course session updates:', supportError)
    }
    return new NextResponse('Updating course trainee statuses or sending emails failed', { status: 500 })
  }

  try {
    await sendCourseTraineeEmails()
    return NextResponse.json(result, { status: 200 })
  } catch (error) {
    console.error('Error in update-course-session-trainee-organizations cron:', error)
    return new NextResponse('Updating course trainee statuses or sending emails failed', { status: 500 })
  }
}
