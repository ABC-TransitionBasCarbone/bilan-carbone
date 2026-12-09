const mockSend = jest.fn()

jest.mock('server-only', () => ({}))
jest.mock('uuid', () => ({ v4: () => 'new-key' }))
jest.mock('@aws-sdk/client-s3', () => ({
  CopyObjectCommand: class {
    constructor(public input: object) {}
  },
  S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
}))

describe('copyFileInBucket', () => {
  it('copies the source into a distinct object with its new ETag', async () => {
    const previousBucket = process.env.SCW_BUCKET_NAME
    process.env.SCW_BUCKET_NAME = 'test-bucket'
    mockSend.mockResolvedValueOnce({ CopyObjectResult: { ETag: 'new-etag' } })
    const { copyFileInBucket } = await import('./scaleway')
    if (previousBucket === undefined) {
      delete process.env.SCW_BUCKET_NAME
    } else {
      process.env.SCW_BUCKET_NAME = previousBucket
    }

    await expect(copyFileInBucket('folder/original file #1.pdf')).resolves.toEqual({
      key: 'new-key',
      ETag: 'new-etag',
    })
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          Bucket: 'test-bucket',
          Key: 'new-key',
          CopySource: 'test-bucket/test-bucket/folder/original%20file%20%231.pdf',
        },
      }),
    )
  })

  it('propagates a copy failure', async () => {
    mockSend.mockClear()
    mockSend.mockRejectedValueOnce(new Error('Copy failed'))
    const { copyFileInBucket } = await import('./scaleway')

    await expect(copyFileInBucket('missing')).rejects.toThrow('Copy failed')
    expect(mockSend).toHaveBeenCalledTimes(1)
  })
})
