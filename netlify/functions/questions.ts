import type { Handler } from '@netlify/functions'
import { requireUserId } from './_shared/auth'
import { handleFunctionError } from './_shared/errors'
import { json, methodNotAllowed } from './_shared/http'
import { prisma } from './_shared/prisma'

const handler: Handler = async (event) => {
  try {
    if (event.httpMethod !== 'GET') {
      return methodNotAllowed(['GET'])
    }

    await requireUserId(event)

    const questions = await prisma.question.findMany({
      where: {
        status: 'published',
        currentRevisionId: {
          not: null,
        },
        currentRevision: {
          is: {
            theme: {
              isActive: true,
            },
          },
        },
      },
      orderBy: {
        id: 'asc',
      },
      include: {
        currentRevision: true,
      },
    })

    return json(
      200,
      questions.flatMap((question) => {
        const revision = question.currentRevision

        if (!revision) {
          return []
        }

        return [
          {
            id: question.id,
            revisionId: revision.id,
            theme: revision.themeCode,
            difficulty: revision.difficulty,
            question: revision.questionText,
            choices: revision.choices,
            answerIndex: revision.correctAnswerIndex,
            explanation: revision.explanation,
            wrongChoiceExplanation: revision.wrongChoiceExplanations,
          },
        ]
      }),
    )
  } catch (error) {
    return handleFunctionError(error)
  }
}

export { handler }
