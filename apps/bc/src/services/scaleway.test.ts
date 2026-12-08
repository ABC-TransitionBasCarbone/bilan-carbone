const mockSend = jest.fn()

jest.mock('server-only', () => ({}))
jest.mock('uuid', () => ({ v4: () => 'new-key' }))
jest.mock('@aws-sdk/client-s3', () => ({
  GetObjectCommand: class {
    constructor(public input: object) {}
  },
  PutObjectCommand: class {
    constructor(public input: object) {}
  },
  S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
}))

describe('copyFileInBucket', () => {
  it('copies the source into a distinct object with its new ETag', async () => {
    const previousBucket = process.env.SCW_BUCKET_NAME
    process.env.SCW_BUCKET_NAME = 'test-bucket'
    mockSend
      .mockResolvedValueOnce({
        Body: { transformToByteArray: async () => Uint8Array.from([1, 2, 3]) },
        ContentType: 'application/pdf',
      })
      .mockResolvedValueOnce({ ETag: 'new-etag' })
    const { copyFileInBucket } = await import('./scaleway')
    if (previousBucket === undefined) {
      delete process.env.SCW_BUCKET_NAME
    } else {
      process.env.SCW_BUCKET_NAME = previousBucket
    }

    await expect(copyFileInBucket('folder/original file.pdf')).resolves.toEqual({ key: 'new-key', ETag: 'new-etag' })
    expect(mockSend).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ input: { Bucket: 'test-bucket', Key: 'folder/original file.pdf' } }),
    )
    expect(mockSend).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        input: {
          Bucket: 'test-bucket',
          Key: 'new-key',
          Body: Buffer.from([1, 2, 3]),
          ContentType: 'application/pdf',
        },
      }),
    )
  })

  it('does not upload a copy when the source has no content', async () => {
    mockSend.mockClear()
    mockSend.mockResolvedValueOnce({})
    const { copyFileInBucket } = await import('./scaleway')

    await expect(copyFileInBucket('missing')).rejects.toThrow('No file content received')
    expect(mockSend).toHaveBeenCalledTimes(1)
  })
})
